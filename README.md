# Boatyard

[Boatyard](https://boatyard.dev) is an Electron project dock for dashboards, web tools, and local development workflows.

It is organized around a global workspace, a project switcher, project-scoped widgets, and project-scoped webapp panes. The app intentionally stays closer to a dashboard/workbench than to a "desktop inside a desktop".

Documentation: [boatyard.dev/doc](https://boatyard.dev/doc/)

## Features

- Register projects with source path, git/repository URLs, development branch, custom provider URLs, and named widget panes.
- Reorder projects in the sidebar and unregister projects from Boatyard without deleting files on disk.
- Persist app state across restarts, including the last active page, window bounds, widget pane layouts, pane splits, and loaded webapp URLs.
- Open project webapps and widget grids in panes with navigation controls, editable URL bar for webapps, tab picker, split panes, close panes, and persisted pane layouts.
- Save project-specific or global proportional pane layouts; matching open panes keep their current content while moving into the selected arrangement.
- Manage a freeform widget grid with lock/unlock, drag-and-drop placement, resize handles, trash dropzone, and opt-in widget installation per project.
- Use built-in project widgets for persistent tmux terminal tabs.
- [Import projects from GitHub](docs/github-project-import.md) with repository analysis, configurable destination rules, and cancellable cloning.
- Extend projects with built-in plugins for Git worktrees, GitHub, Pier, Twicc, and Telegram panes, widgets, settings, and services.
- Configure global settings for projects base path, webapp overlay blur, password handling, plugins, and installed widgets.

## Requirements

- Node.js 22 or newer
- npm
- Git, for project and worktree inspection
- tmux, for the terminal widget

Optional plugin dependencies:

- [Twicc](https://github.com/twidi/twicc), for Twicc project/session panes, widgets, and project creation helpers.
- [Pier](https://github.com/LeoPartt/pier), for Pier preview panes and URL widgets.
- [GitHub CLI](https://cli.github.com/), authenticated with `gh auth login`, for GitHub Actions, pull request widgets, project status icons, and repository import.
- Telegram API credentials, for Telegram project topic panes and widgets.

## Install

Download the latest Linux AppImage from the GitHub release page, make it executable, and run it:

```sh
chmod +x Boatyard-x.y.z.AppImage
./Boatyard-x.y.z.AppImage
```

On first launch from an AppImage, Boatyard copies itself into `~/.boatyard/bin/` and creates or updates a `boatyard` symlink in `~/.local/bin/`. Make sure `~/.local/bin` is in your `PATH` to launch Boatyard from a terminal.

After that first launch, start Boatyard with:

```sh
boatyard
```

For development from a source checkout, install dependencies with:

```sh
npm install
```

Installation also rebuilds native dependencies, including `node-pty`, for the
installed Electron version. On Debian/Ubuntu, install the native build tools with
`sudo apt install build-essential python3` before installing dependencies.

If an existing checkout fails to load `pty.node`, repair its native dependencies
and start it again:

```sh
npm run rebuild:native
make run
```

## Run

```sh
npm run dev
```

For local manual testing from this checkout, you can use:

```sh
make run
```

`make run` starts the checkout with the local `default` Boatyard profile. If a legacy `.boatyard-state.json` file exists in the checkout, it is backed up and migrated into `./.boatyard/profiles/default/`.

## Configuration

Most configuration is available inside the app:

- Global settings: projects base path, presentation blur, password handling, plugin settings, and installed widgets.
- Project settings: identity, source path, git/repository URLs, plugin settings, and additional project URLs.
- Project danger zone: unregisters a project from Boatyard state only.

Boatyard separates its own configuration from Chromium's profile:

- Chromium/Electron user data defaults to `~/.config/boatyard`. It owns cookies, cache, IndexedDB, and the shared persistent webapp partition. Set `BOATYARD_USER_DATA_PATH` only when deliberately creating a separate Chromium profile and process.
- Packaged Boatyard configuration defaults to `~/.boatyard/profiles/default/`. Development builds keep the equivalent state below `./.boatyard/profiles/default/` in their checkout, so they do not overwrite the installed application's configuration. The configuration root also owns global `secrets.json`, installed AppImages in `bin/`, and update staging files. Each profile owns its projects, settings, layouts, window sessions, and plugin configuration.

Use a profile name to open another Boatyard configuration profile in the existing process:

```sh
boatyard --profile work
```

Launching Boatyard again with the same Chromium user-data directory never starts a second Electron process. A matching `--profile` focuses its existing window; a different `--profile` creates windows for that configuration profile in the primary process while all webapps continue to share the same Chromium sessions.

To run a deliberately separate Chromium profile at the same time, set a different `BOATYARD_USER_DATA_PATH` and use a different `--profile` so the two processes do not write the same Boatyard configuration directory.

Saved credentials are global across Boatyard profiles: Boatyard keeps their `safeStorage`-encrypted values in `secrets.json` at the configuration root, with strict file permissions. Existing root-level profile directories are migrated into `profiles/`; an implicit legacy state is migrated into `profiles/default`; and `BOATYARD_STATE_PATH` remains an explicit legacy migration input for the selected profile. In either case, Boatyard backs up the legacy JSON file before importing it into split configuration files.

On Linux systems with the NVIDIA driver loaded, video uses software decoding to protect WebGL from GPU process failures. WebGL and compositing remain accelerated. See [graphics diagnostics](docs/graphics-diagnostics.md) for decoder overrides and an isolated reproduction test.

## Packaging

Boatyard uses `electron-builder` for local packaging.

```sh
make check
```

`make check` runs lint and tests.

```sh
make build
```

`make build` runs lint and tests, then creates an unpacked Linux app under `dist/linux-unpacked`.

```sh
make package
```

`make package` is an alias for `make build`.

```sh
make dist
```

`make dist` runs lint and tests, then creates a Linux AppImage under `dist/`.

## Plugin API

Plugins are registered in the renderer through `window.BoatyardPluginRegistry.register(manifest, runtime)`.

The manifest must provide a namespaced `id`, `name`, `version`, and `apiVersion`. Contribution ids must be prefixed by the plugin id. Runtime activation receives a `ctx` object with these capabilities:

- `ctx.status.set(status)`: reports plugin state, summary, details, and optional actions.
- `ctx.panes.register(definition)`: contributes project panes. `kind: "wcv"` panes provide `resolveUrl`; `kind: "dom"` panes provide `render`. Optional `isAvailable` hides panes outside their supported project context. `resolveNavigation` can declare a shared, sticky section bar with generic webapp and URL targets while the plugin retains ownership of provider-specific routes; `browserControls` selects a full toolbar, compact menu, or hidden browser chrome. WCV panes can combine `renderSidePanel` with `resolveSidePanel` to add a left or right DOM companion whose visibility and draggable width are remembered without reloading the web content. A pane used only as an internal navigation target can set `showInMenu: false`, and `replacesWebAppIds` can hide superseded core webapps in supported project contexts. Pane definitions can provide a built-in `icon`, an `iconUrl`, and `iconOnly: true` for a compact current tab. Optional `minWidth` and `minHeight` values accept `px` or `em`; both default to `200px` and constrain split resizing. The pane selector always keeps the icon and name visible; URL-backed panes use their origin favicon when no explicit icon is configured and fall back to a name initial.
- `ctx.widgets.register(definition)`: contributes one or more project widgets through the widget registry.
- `ctx.settings.registerGlobalSection(section)`: contributes global plugin settings. Global settings are edited from the plugin card cog dialog.
- `ctx.settings.registerProjectSection(section)`: contributes project plugin settings in the project settings form.
- `ctx.services.provide(serviceId, implementation)`: exposes a namespaced service callable by Boatyard or other plugins through `BoatyardPluginRegistry.getService`.
- `ctx.events.on(eventName, handler)`: listens to core or plugin events and is automatically cleaned up when the plugin is disabled or reloaded.

Plugin settings fields currently support:

- `key`, `label`, `type`, `valueType`, `placeholder`, and `required`.
- `defaultValue`, either a static value or a function receiving `{ project, coreFields }`. If the user leaves the field empty, the default is persisted on save. If the user typed a value, the user value wins.
- `action`, which renders a small field action with `label`, `pendingLabel`, `message`, and async `run({ project, coreFields, fields })`.

Project setting event payloads expose a scoped field API through `event.fields`:

- `getValue(key)`
- `setValue(key, value, options)`
- `isEdited(key)`
- `setDefaultValue(key, value)`
- `setActionVisible(key, visible)`
- `setActionMessage(key, message)`

Core project form events currently emitted:

- `boatyard.projectForm.coreFieldChanged`
- `boatyard.projectForm.sourcePathInspected`

Implemented built-in plugins:

- `boatyard.github`: a repository pane with sticky Overview, Code, Issues, Pull requests, Actions, and Settings navigation; an Overview pane that reuses the Actions and Pull Requests widget views; the standalone project widgets; and a priority-driven project status icon. GitHub projects migrate legacy Repo pane selections to the GitHub Code surface, while the generic Repo pane remains available with a Git icon for other Git hosts. The section positions stay fixed while repository views expose browser controls through a dismissible overlay, including the existing right-click history and hard-reload actions. These surfaces use the project's repository URL, share cached refreshes, hidden workflow state, and filter behavior, and route API work through a plugin-local priority queue with a shared rate-limit cooldown. Review and CI states remain independent. Completed workflow results appear only after Boatyard has observed the workflow running, then remain until the project is selected again.
- `boatyard.fileEditor`: a project file editor with syntax highlighting, search/replace, local drafts, and disk-change detection. See [File Editor](docs/file-editor.md).
- `boatyard.pier`: Pier URLs widget, Pier preview pane, global/project settings, and service.
- [Open a TwiCC session by ID through Boatyard MCP](docs/twicc-session-mcp.md).
- [Create a Boatyard project through MCP](docs/project-creation-mcp.md).
- [Click web content through Boatyard MCP](docs/pane-click-mcp.md).
- [Fill form fields through Boatyard MCP](docs/pane-fill-mcp.md).
- `boatyard.twicc`: Twicc conversation pane with a configurable, resizable Session Flow sidebar and compact browser controls; standalone Session Flow pane and widget; a TwiCC Timeline pane in Global; global/project settings; project creation action; and service.
- `boatyard.telegram`: Telegram project topic pane, widget, global/project settings, and service.

In Global, select **TwiCC Timeline** from a pane menu to view activity across
projects using the configured TwiCC instance. Opening a session from this pane
activates its owning Boatyard project and conversation pane. Opening TwiCC's
global timeline from a project activates the existing Global timeline pane, or
selects it in the first Global pane if needed. Project-specific timelines stay
in their project. Routing restores the source view through in-page navigation
and reuses the Global pane's current URL and filters. Sessions without a matching
Boatyard project remain available inside TwiCC.

Drag a Session Flow card onto an open TwiCC chat to insert a named session link
in its draft. The card stays in its lane. The card menu also offers **Insert link
in message**, targeting the last focused TwiCC chat in the same window when that
chat is still visible. Open and focus a chat first if no destination is available.
Both actions preserve the existing draft and never send the message.

The global Twicc plugin settings include an **In progress inactivity cutoff
(days)**, defaulting to 15 (0 disables folding). Older inactive sessions appear
in a collapsed **Older sessions** section with **Mark done** and **Archive** icon buttons for the whole section.
Archiving asks for confirmation; individual actions remain in each card menu. Running sessions remain visible, and searching opens
matching older sessions. Folding does not change a session's lane or archive it.
**New session position** defaults to **Top** and can be set to **Bottom** for
In progress sessions created through Boatyard, MCP, or TwiCC. Explicit manual
ordering and spawned-session placement remain respected.

In Session Flow, the search field filters sessions by title or branch, ignoring
case. Escape in the field clears the filter; bulk selection and archive actions
apply only to matching sessions. Ctrl/Cmd-click toggles individual selections and Shift-click
selects a range in display order. Selected cards have a thicker left border.
Right-click or use a selected card's `…` menu to move the selection to In progress,
Backlog, or Done; opening the menu on an unselected card targets only that card.
Plain click clears the selection and opens the session, while Escape clears the
selection without navigating. Drag near the top or bottom edge to scroll the
board, or the hovered lane in the horizontal layout.
Sessions whose original conversation files are missing in TwiCC display a
Source missing badge; their metadata can still be edited. Moves check the
complete destination order before saving and leave unchanged positions
untouched. TwiCC decides whether an update is allowed, and rejections identify
the affected session and preserve the backend's reason.
Confirming a bulk archive closes the dialog immediately. Archiving continues
in the background, with progress and any failure details shown on the board.

## Remote access

See [Boatyard Remote](docs/remote-access.md) for the opt-in embedded server,
browser client, WebRTC streaming and mobile controls.

## Development

```sh
npm run lint
npm test
```

`npm run lint` performs JavaScript syntax checks with Node. `npm test` runs the store, plugin registry, widget registry, terminal service, GitHub service and widget renderer, Twicc service, and plugin field tests.

The smoke entrypoint is also available:

```sh
npm run smoke
```

## Current Limitations

- Plugins are local built-ins for now; third-party plugin installation is not implemented yet.
- Plugin APIs are still versioned as `0.1` and can change while the contract is being hardened.
