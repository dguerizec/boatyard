# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). As a small deviation, each release opens with a one-line **Summary** recapping its highlights, and some entries include illustrative screenshots in nested sub-lists.

## [0.22.1] - 2026-12-05

### Summary

- **v0.22.1: Safer TwiCC updates** — TwiCC updates now wait until sessions are idle and you confirm the restart before installing.

### Fixed

- **TwiCC update timing** — Postponing an update leaves the current installation intact, and confirmed updates restart immediately after installation to avoid errors in the running backend.

## [0.22.0] - 2026-11-28

### Summary

- **v0.22.0: Import and Session Flow** — Import GitHub projects, navigate TwiCC across projects, organize sessions more easily, and benefit from improved graphics stability on Linux with NVIDIA.

### Added

- **GitHub project import** — Paste a repository link, review its details and suggested destination, then clone with progress and cancellation before completing project setup.
- **Import destination rules** — Configure ordered rules in Global settings to suggest directories based on repository origin, ownership, contributions, visibility, and fork status.
- **Global TwiCC timeline** — Browse activity across projects, open sessions in their owning project, and return to the Global timeline.
- **Session links from Session Flow** — Insert a named session link into the last focused visible TwiCC chat from a card menu, or drag a card into a chat while preserving its draft.

### Changed

- **Inactive session folding** — Fold older In progress sessions into a compact section with bulk done and archive actions. The inactivity threshold defaults to 15 days and can be changed or disabled.
- **New session placement** — New In progress sessions appear at the top by default, with a Global setting to place them at the bottom.
- **Clearer plugin settings** — Settings with two to six choices now show radio buttons so options can be compared directly.

### Fixed

- **NVIDIA graphics stability on Linux** — Use software video decoding when the NVIDIA kernel driver is loaded to avoid GPU crashes while keeping WebGL and compositing accelerated.

## [0.21.1] - 2026-10-19

### Summary

- **v0.21.1: Inbox Alerts Restored** — TwiCC inbox alerts work again with the redesigned sidebar navigation.

### Fixed

- **TwiCC inbox attention** — The toolbar alert now detects incoming peer messages with either an expanded or collapsed sidebar, while remaining compatible with older TwiCC versions.

## [0.21.0] - 2026-10-17

### Summary

- **v0.21.0: Tables and Session Control** — Edit delimited files as tables, organize TwiCC sessions with selection and filtering, and see projects and workloads refresh automatically.

### Added

- **Editable tables** — Edit CSV and related delimited files in a table, sort by text or numeric values, and drag rows to reorder them.
- **Session selection and menus** — Select multiple TwiCC sessions with Ctrl/Command-click or Shift-click, then move them using right-click or ellipsis menus.
- **Session filtering** — Find TwiCC sessions by title or branch, with bulk archiving limited to matching sessions.

### Fixed

- **Responsive bulk archiving** — Archive confirmation closes immediately while the board shows progress, completion counts, and failure details; failed sessions remain available.
- **Stale session updates** — Update session metadata even when the original conversation file is missing, with clearer explanations when an update fails.
- **Automatic project refresh** — Projects created by connected assistants appear in sidebars across open windows without disrupting panes or unsaved settings.
- **Fresh Pier workload menus** — Opening the pane menu refreshes available Pier workloads while preserving focus, scroll position, and cached entries if discovery fails.

## [0.20.0] - 2026-10-13

### Summary

- **v0.20.0: Share Your Workspace** — Access Boatyard from your browser, invite others to view selected projects, and collaborate through group chat and moderated voice conversations.

### Added

- **Browser Remote access** — Control your workspace from a browser with zoom, navigation, and automatic connection recovery; local mouse or keyboard input pauses remote control until you resume it.
- **Read-only project sharing** — Let guests view selected projects, hide your screen when needed, and keep new projects private by default.
- **Participant access controls** — Invite guests with reusable personal or group codes, optionally approve join requests, and disconnect individual participants or revoke their access.
- **Sharing that survives restarts** — Restore sharing settings and admitted guests after an app restart, with automatic reconnection after interruptions and explicit Stop ending active access.
- **Group chat with images** — Exchange messages and pasted images with participants, see unread alerts, and revisit locally saved conversations as the host.
- **Moderated voice conversations** — Talk with Remote and Share participants using microphone controls, raised hands, and speaker-only, open-discussion, or Q&A modes.
- **Share sidebar** — Keep participants, admission requests, and chat close at hand in a pinnable, resizable sidebar that remembers your preferences and shows connection status.
- **Separate browser apps** — Install Remote and Share as distinct browser apps with their own names and icons.
- **Pane visibility for assistants** — Connected assistants can identify visible panes and understand why others are unavailable for capture.

### Fixed

- **Captures beside expanded panes** — Connected assistants can capture visible neighboring panes and multiple expanded panes while covered content remains excluded.

### Documentation

- **Remote and Share guide** — New documentation covers browser access, project privacy, invitations, reconnection, chat, and voice moderation.

## [0.19.0] - 2026-10-07

### Summary

- **v0.19.0: A Clearer Workspace** — Explore images with richer previews, automate more workspace actions, and enjoy refreshed styling with more reliable panes and Kanban boards.

### Added

- **Interactive image previews** — View images with fit-to-pane, actual size, zoom, panning, and pixelated rendering, with framing preserved across navigation and large images opened after confirmation.
- **Terminal memory usage** — See RAM usage beside the active shell name in each terminal footer, including its child processes.
- **Web pane automation** — Connected assistants can click web content, fill forms, and use saved local credentials through guarded MCP interactions.
- **Project creation through MCP** — Connected assistants can create Boatyard projects within the configured projects folder and optionally create and link a trusted TwiCC project.

### Changed

- **Refreshed themes** — Updated dark and light colors, compact pane controls, refined content menus, and softer pane frames bring a more consistent appearance across the app.
- **Empty new panes** — New unassigned panes show a Boatyard watermark; splitting keeps the original content and adds an empty neighbor.
- **Preview link destinations** — Web links in File Editor previews now open the shared destination chooser, while local files and page anchors retain their existing navigation.

### Fixed

- **Reliable Kanban moves** — TwiCC boards preserve active interactions during refreshes, process successive moves in order, and align drag previews with drop positions in both board orientations.
- **Safer assistant-driven Kanban changes** — MCP actions check the observed board state before making changes and report partial or uncertain results without automatically repeating them.
- **New project layouts** — Newly created projects correctly apply their initial panes and start at screen size with panning disabled.
- **Project switching** — Repeated navigation releases unused pane resources and avoids unnecessary pane reloads.
- **Sidebar navigation** — Projects remain reachable at the bottom of the sidebar in Hugescreen, and selecting Global closes the temporary sidebar while preserving pinned mode.

### Security

- **Preview security updates** — Updated preview sanitization and mathematical rendering components address known vulnerabilities.

### Documentation

- **MCP integration guides** — New guides explain project creation, web pane interactions, credential autofill, and TwiCC Kanban automation.

## [0.18.1] - 2026-09-30

### Summary

- **v0.18.1: GitHub in Place** — GitHub Overview links now open in the matching tab within their originating pane.

### Fixed

- **GitHub Overview navigation** — Workflow, job, and pull request links open in the corresponding GitHub section of the same pane, keeping other panes unchanged.

## [0.18.0] - 2026-09-26

### Summary

- **v0.18.0: Room to Arrange** — Shape your workspace with smarter pane resizing, permanent expansions, and Hugescreen settings that follow your projects and saved layouts.

### Added

- **Keep expanded panes** — Make an expanded pane’s current size and position permanent from its context menu, removing covered panes while keeping its content open.
- **Smarter divider dragging** — Resize individual branches at four-way crossings, move connected dividers together by dragging an intersection, and snap nearby dividers into alignment.
- **Hugescreen persistence** — Each project remembers its window size, enabled status, and pan mode; saved layouts capture these settings, and layout undo restores them.
- **Apply Hugescreen across projects** — Copy size and pan settings to all existing projects and the global workspace in your current profile.

### Changed

- **Clearer resize previews** — Hover highlights show exactly which divider segments will move together.
- **Richer layout previews** — Saved layouts display their Hugescreen dimensions, proportions, and pan settings, with oversized layouts marked in the list.
- **Shared edge zones** — Hugescreen edge zones are now shared across projects on the same machine and remain independent of saved layouts.

### Fixed

- **Continuous expanded-pane resizing** — Dragging an expanded pane’s boundary now moves its full visible length, even when it spans multiple dividers.
- **Pane context menus** — Menus stay inside their source pane when space allows and remain visible over embedded web content.
- **Consistent app icon** — The renderer favicon now uses the official Boatyard mark.

## [0.17.2] - 2026-09-24

### Summary

- **v0.17.2: TwiCC in Sync** — Keep the session board and resource monitor compatible with both legacy and newer TwiCC APIs.

### Fixed

- **TwiCC compatibility** — Sessions, metadata, and process status now load correctly across legacy, transitional, and newer TwiCC versions, keeping the board and resource monitor working consistently.

## [0.17.1] - 2026-09-23

### Summary

- **v0.17.1: Step into View** — Navigate oversized windows with animated edge steps and adjustable trigger zones, with smoother resizing and dropdown interactions.

### Added

- **Edge steps panning** — Pause the pointer at a screen edge to pan by half a screen with overlap, keeping the pointer anchored to the same content during the animation. Available on supported X11 and XWayland setups, with the mode saved per window.
- **Adjustable edge zones** — Configure each edge’s trigger width in the sizing preview, with settings saved per window.

### Fixed

- **Resizing maximized and fullscreen windows** — Applying a screen-relative size now automatically restores windowed mode before resizing.
- **Dropdown interactions** — Panning pauses while native dropdowns are open in workspace and embedded pages, then resumes without a sudden jump.

### Documentation

- **Expanded Hugescreen guide** — Covers edge steps, configurable trigger zones, dropdown behavior, and platform requirements.

## [0.17.0] - 2026-09-21

### Summary

- **v0.17.0: Room to Roam** — Expand Boatyard beyond your screen and navigate oversized windows with precise pointer panning and visual sizing controls.

### Added

- **Hugescreen panning** — Pan oversized windows without changing their size or zoom, including while dragging items across workspace and embedded web content.
- **Quick pan controls** — Toggle panning with a double Ctrl tap, Ctrl+Shift+H, or the toolbar’s Pan switch, with a highlighted indicator when active. Panning enables automatically for oversized windows on startup and after resizing.
- **Visual window sizing** — Adjust width and height independently from 1× to 5× the screen size, with half-step snapping, live pixel dimensions, and a proportional preview before applying.
- **Precise pointer movement** — Slow movements provide finer control, while approaching screen edges increases travel to reach distant content. Motion filtering reduces accidental panning, and native title bars and borders remain reachable.

### Documentation

- **Hugescreen guide** — Explains sizing controls, panning shortcuts, pointer behavior, and platform limitations.

## [0.16.1] - 2026-09-21

### Summary

- **v0.16.1: Beyond the Block** — Search across large files, jump directly to lines with Vim, and paste hexadecimal data across loaded sections.

### Added

- **Whole-file literal search** — Find text throughout large files, including unsaved edits and sections outside the current view.
- **Vim line jumps** — Jump to a line anywhere in a large file using Vim commands.
- **Log and JSONL highlighting** — Read logs and JSON Lines files with line-oriented syntax highlighting.

### Changed

- **Large-file edits** — Edits can exceed the loading block size, and growing documents can transition to section-based editing.
- **Hexadecimal pasting** — Overwrite bytes across section boundaries in one operation, with a single undo step.

### Documentation

- **Large-file controls and limits** — Clarifies whole-file search, Vim line jumps, hexadecimal pasting, and remaining limits on text navigation and search.

## [0.16.0] - 2026-09-21

### Summary

- **v0.16.0: Files at Your Fingertips** — Edit files directly in Boatyard with persistent tabs, live previews, Git diffs, linked panes, and hexadecimal editing.

### Added

- **File Editor pane** — Open project or external files with syntax highlighting, search, persistent tabs, and restored cursor and scroll positions.
- **Draft recovery and safe saves** — Recover unsaved edits after reloads, detect conflicting disk changes before saving, and choose whether to save or discard edits when closing tabs.
- **Project and worktree browsing** — Browse files in a resizable sidebar and switch between existing Git worktrees, with separate tabs and drafts for each root.
- **Live previews and images** — Preview Markdown, HTML, and Mermaid drafts, and view images with their dimensions and file size.
- **Linked editor panes** — Drag Preview, Hex, or Git diff controls onto another pane to share drafts and tab navigation while keeping separate views. Linked text and Hex panes also synchronize selections.
- **Editable Git diffs** — See file status and compare unsaved edits against HEAD using inline or side-by-side layouts, with change navigation, expandable deleted lines, and text-level highlights.
- **Hexadecimal editing** — Inspect and edit bytes alongside ASCII, select ranges in either column, and navigate large files with continuous scrolling.
- **Large-file editing** — Navigate and edit large text and binary files while retaining changes across sections, shared undo history, and recoverable drafts.
- **Vim and line wrapping** — Toggle Vim keybindings and line wrapping per pane or set their defaults in File Editor settings, with support for Vim save and quit commands.

### Fixed

- **Codex connections** — Boatyard now uses Codex’s own connection commands to manage MCP access, preserving unrelated settings and recovering safely from failed connection changes.

### Documentation

- **File Editor guide** — Documents editing, previews, Git comparisons, linked panes, worktree browsing, keyboard controls, and supported file limits.

## [0.15.0] - 2026-09-18

### Summary

- **v0.15.0: Smoother Navigation** — Adds clickable terminal links and assistant-driven project and session navigation, while fixing Telegram history positioning, sidebar menus, and TwiCC usage warnings.

### Added

- **Terminal web links** — Hold Ctrl and click an HTTP or HTTPS link in a terminal to open it in your external browser.
- **Project switching through MCP** — Connected assistants can switch a selected Boatyard window to a project or the Global view.
- **TwiCC session navigation** — Connected assistants can open a TwiCC session by ID in a selected conversation pane without replacing unrelated panes.

### Fixed

- **Telegram history positioning** — Loaded conversations now appear at the latest message and stay positioned as images load, while preserving manual scrolling through history.
- **Sidebar context menus** — The overlay sidebar stays open while a project or group menu is active, and Escape closes the menu before dismissing the sidebar.
- **TwiCC usage warnings** — Low burn rates now display correctly instead of triggering inflated usage warnings and premature exhaustion forecasts.

### Documentation

- **TwiCC session navigation guide** — Documents MCP setup, session opening, and recovery when navigation needs manual attention.

## [0.14.1] - 2026-09-09

### Summary

- **v0.14.1: Stable Mobile Previews** — Keeps mobile previews at your chosen dimensions while fitting their visible content within pane boundaries.

### Fixed

- **Mobile viewport sizing** — Resizing a pane no longer changes the embedded page’s mobile layout. Your selected dimensions persist across navigation and reloads, and content stays clipped to the pane.

## [0.14.0] - 2026-09-09

### Summary

- **v0.14.0: Smoother Panes and Connected Workflows** — Adds pane dragging, richer TwiCC controls, and agent screenshots while improving Telegram updates, Pier actions, and everyday navigation.

### Added

- **Pane dragging** — Drag pane toolbars to slide panes or expanded groups while preserving their dimensions and resizing neighboring panes.
- **TwiCC service controls** — Upgrade and restart the local TwiCC service from Resources, with idle-session checks and confirmation before restarting.
- **TwiCC Peer inbox** — Open the inbox from the pane toolbar in a separate window, with an attention badge, while keeping your active pane available.
- **Agent Kanban controls** — Agents can list project sessions, move them between lanes, and adjust their priority through Boatyard’s MCP tools.
- **Pane screenshots for agents** — Agents can capture visible panes, including embedded web content, with optional cropping.
- **Project settings shortcuts** — Open settings from sidebar project and pinned shortcut menus, then use Back to return to the project.

### Changed

- **Pier workload controls** — Separate start/update and stop actions make workload operations explicit, with stop available only for running workloads.
- **TwiCC Done lane** — The former Testing lane becomes Done, with existing session assignments migrated automatically.

### Fixed

- **Telegram message buttons** — Interactive bot choices now appear and work in Telegram panes and widgets.
- **Live Telegram updates** — Incoming messages and edits continue arriving after Boatyard restarts.
- **Background reload focus** — Web app reloads in background panes no longer steal keyboard input from the pane you are using.
- **Password save prompts** — A single form submission no longer opens duplicate save confirmations.
- **Open URL dialog placement** — The dialog stays within the Boatyard window, including when opened from panes near its edges.
- **Terminal tab renaming** — Renaming a tab again starts with its current label instead of its original name.
- **Pier removal options** — Worktree removal now offers explicit volume and image retention controls and clarifies what will be deleted by default.

## [0.13.0] - 2026-08-21

### Summary

- **v0.13.0: Workspace Status Polish** — Improves Git worktree visibility, TwiCC navigation, Session Flow stability, and Pier workload status after updating.

### Added

- **Git worktree status view** — Git worktree panes and widgets now share a richer status surface with per-worktree state and branch conflict inspection.
- **Cross-project TwiCC navigation** — TwiCC session links can open the owning Boatyard project or worktree and soft-navigate same-project views without a full reload.

### Fixed

- **Pier workload health** — Pier workload status now reflects container health, runtime state, and exit codes so failed workloads stay visible and actionable.
- **Session Flow ordering** — Session Flow keeps creators, users, direct sessions, and children in more predictable positions.
- **Session Flow dragging** — Drag insertion now follows the pointer position more reliably.
- **Trusted TwiCC projects** — Projects created through TwiCC now consistently inherit the expected Boatyard trust policy.
- **Missing pane assignments** — Empty panes are selected when a saved web app assignment is unavailable, while valid pane selections are preserved.

### Internal

- **Release commit policy** — Generated release commits now use a conventional subject and explanatory body for compatibility with the repository commit policy.

## [0.12.0] - 2026-08-17

### Summary

- **v0.12.0: Agent Workspace Controls** — Adds MCP-powered pane automation, Git worktree tools, and a TwiCC sidebar while tightening embedded app reliability.

### Added

- **MCP pane controls** — Agents can inspect panes, switch pane types, adjust mobile viewport settings, and navigate web panes through authenticated local MCP controls.
- **Managed MCP connections** — Boatyard can install MCP agent connections and the matching Boatyard MCP skill from Global Settings.
- **Session Flow sidebar** — TwiCC panes now include a resizable Session Flow side panel for keeping conversation context visible beside the active pane.
- **Git worktrees widget** — A new widget shows repository worktrees inside Boatyard.
- **Worktree terminal launcher** — Terminal tabs can now be launched directly for Git worktrees.

### Fixed

- **Window shutdown stability** — Renderer messages are now guarded during window shutdown to avoid sends into closed windows.
- **Pier pane navigation** — Manually navigated Pier web panes now keep their live URL instead of being forced back during refresh.
- **TwiCC project status** — TwiCC panes now prioritize active working status instead of showing a project as idle too early.

### Removed

- **Hawser integration** — The built-in Hawser plugin and its settings have been removed.

### Documentation

- **Plugin and MCP docs** — Updated the plugin API, README, manual, and bundled Boatyard MCP skill documentation.

## [0.11.0] - 2026-08-16

### Summary

- **v0.11.0: Reusable Layouts** — Adds reusable workspace layouts while improving TwiCC session visibility and embedded webapp reliability.

### Added

- **Workspace layout library** — Save, preview, update, delete, and apply reusable pane arrangements for a project or across all projects.
- **Initial project layouts** — Choose a saved pane layout while creating a project, with unavailable pane types opening as empty panes.
- **Layout undo** — Applying a layout now keeps matching open panes loaded and offers a quick undo.
- **TwiCC session indicators** — Session Flow cards now show when TwiCC is working, waiting for input, or has an unread response.

### Changed

- **Trusted TwiCC project creation** — TwiCC projects created from Boatyard now use the Boatyard project name and are created as trusted projects.
- **Compact workspace windows** — Boatyard now supports smaller workspace window sizes for tighter workbench layouts.

### Fixed

- **New TwiCC sessions** — Newly started TwiCC sessions now stay in progress instead of appearing done too early.
- **Webapp navigation** — Back and Forward actions now use Electron's navigation history APIs for more reliable embedded browsing.
- **Deferred webapp popups** — Popups opened from trusted clicks are preserved when a page completes the popup flow asynchronously.
- **Webapp lifecycle cleanup** — Stale or destroyed embedded web views are now detached and closed more reliably.
- **Mobile viewport settings** — Mobile development viewport state is now isolated per pane, preventing one pane from overwriting another.

## [0.10.1] - 2026-08-14

### Summary

- **v0.10.1: Pier Widget Controls** — Refines the Pier widget into a clearer worktree control surface with better URL opening, safer actions, and steadier refresh behavior.

### Added

- **Pier worktree action menu** — Worktree rows now include a compact menu for opening URLs, copying URLs, copying worktree paths, and removing removable worktrees.
- **Widget URL choices** — Pier URLs opened from the widget now use Boatyard's shared Open URL flow, including same-pane, split-pane, existing-pane, and saved-rule choices.

### Changed

- **Simpler Pier widget** — The Pier widget is now labeled "Pier", shows a worktree count, uses compact create and refresh controls, and keeps the main row focused on worktree names and status.
- **Cleaner tab selection** — Pier entry point toggles are grouped under a clearer "Tabs" control and apply consistently across running worktrees.
- **Primary worktree priority** — The primary project worktree is shown first, with other worktrees sorted predictably by name.

### Fixed

- **Pier widget refreshes** — Refreshing Pier data now preserves existing rows when possible, avoiding unnecessary pane disruption while the widget updates.
- **Pier menu overlays** — Opening Pier row menus now freezes overlapping web views while the menu is active, preventing embedded content from drawing over the menu.
- **Safer Pier actions** — Stopped worktrees no longer expose active Open URL actions, and the primary project worktree no longer shows a remove action.

## [0.10.0] - 2026-08-13

### Summary

- **v0.10.0: Resource Visibility** — Adds a Linux Resources pane and improves terminal/session reliability across windows and shutdowns.

### Added

- **Linux Resources pane** — New global Resources view shows memory, process, and container usage for embedded web apps, terminals, Pier workloads, and the local TwiCC service.
- **Project resource breakdowns** — Pier and TwiCC resource usage is grouped by project so busy workspaces are easier to identify.
- **Terminal resource details** — Terminal sessions now report per-session usage in the Resources pane.

### Fixed

- **Terminal state per window** — Terminal state is now persisted per window instead of leaking or overwriting state across separate windows.
- **Terminal cleanup** — Transient terminal client sessions now detach cleanly, stale sessions remain visible and removable, and orphaned sessions are recovered more safely.
- **Shutdown reliability** — Terminal sessions are handled more safely during app startup and shutdown.
- **Pane minimum sizes** — Pane resizing now uses stable physical minimums, improving layout behavior in dense resource views.

## [0.9.16] - 2026-08-10

### Summary

- **v0.9.16: Smarter GitHub Refreshes** — Improves GitHub status updates and keeps pane controls reliable while working in expanded layouts.

### Changed

- **GitHub refresh behavior** — GitHub Actions and Pull Requests now share coordinated polling, reducing duplicate refreshes across repository views.
- **GitHub rate limits** — When GitHub rate limits are reached, refreshes now wait for the retry window instead of repeatedly failing.

### Fixed

- **Pane actions in expanded layouts** — Split and close controls now stay available for panes outside an active expanded area.
- **Protected expanded panes** — Boatyard now prevents splitting or closing panes that are currently covered by an active pane expansion.
- **Pane minimum sizes** — Split resizing now uses pane minimum widths and heights instead of screen-relative limits, preserving neighboring pane sizes when split layouts rotate.

## [0.9.15] - 2026-08-10

### Summary

- **v0.9.15: GitHub Repository Navigation** — Adds a dedicated GitHub repository experience with sticky sections, an overview pane, and cleaner navigation controls.

### Added

- **GitHub repository pane** — GitHub projects now get a dedicated pane with Overview, Code, Issues, Pull requests, Actions, and Settings sections.
- **GitHub overview** — The new Overview section brings Actions and Pull Requests together in one place.

### Changed

- **Repository tabs** — GitHub repositories now open through the GitHub pane, while the generic Repo pane remains available for other Git hosts.
- **Browser controls** — Repository section panes keep navigation visible and move browser controls into a compact overlay.

### Fixed

- **Workflow visibility sync** — Hiding or restoring GitHub workflow runs now stays consistent across GitHub widgets and the new overview pane.

### Documentation

- **Integration pane docs** — Updated the README and manual to describe provider-specific pane navigation and the new GitHub repository pane.

## [0.9.14] - 2026-08-08

### Summary

- **v0.9.14: Workflow Visibility & Usage Pace** — Adds clearer GitHub workflow controls, paced usage indicators, and smoother pane interactions.

### Added

- **Hidden workflow runs** — GitHub panes can now manage hidden workflow runs so noisy or irrelevant runs stay out of the way.
- **TwiCC usage pace bars** — TwiCC usage views now show paced bars that make current usage easier to scan.

### Changed

- **GitHub refresh pacing** — GitHub data refreshes are now scheduled more consistently to reduce bursts and keep the pane responsive.
- **Pane expansion tooltip** — Pane expansion controls now describe their behavior more clearly.

### Fixed

- **Split resizers** — Pane split resizers remain interactive after recent layout expansion changes.

## [0.9.13] - 2026-08-08

### Summary

- **v0.9.13: Layout Brush & Draft Recovery** — Adds faster pane expansion controls and keeps TwiCC session drafts available while you work.

### Added

- **Pane expansion brush** — Expand and restore panes more fluidly when adjusting your workspace layout.
- **TwiCC draft preservation** — TwiCC session prompts now keep draft text so unfinished messages are not lost while navigating.

## [0.9.12] - 2026-08-07

### Summary

- **v0.9.12: Pane Controls & Prompt Attachments** — Adds richer Pier and TwiCC workflows while polishing scrolling, terminal theming, and session-card editing.

### Added

- **Selectable Pier pane entry points** — Open Pier views directly from the pane picker so workspace layouts can include the Pier tools you need.
- **Image paste for TwiCC prompts** — Paste images into TwiCC session prompts and send them with your message.
- **Ctrl+Enter prompt submit** — Submit TwiCC session prompts with `Ctrl+Enter` for faster keyboard-driven creation.

### Changed

- **Compact scrollbars** — Web content now uses slimmer default scrollbars that take up less space.
- **Terminal theme sync** — Terminal surfaces now follow the selected Boatyard appearance more consistently.

### Fixed

- **TwiCC card renaming** — Double-clicking a TwiCC session card reliably starts renaming again.

## [0.9.11] - 2026-08-05

### Summary

- **v0.9.11: Light Theme & Session Renaming** — Choose a persistent light appearance across Boatyard and embedded web views, and rename TwiCC sessions directly from Session Flow.

### Added

- **Persistent light theme** — Switch between light and dark appearances, with your choice remembered across launches and applied throughout built-in widgets.
- **Session renaming from Flow** — Rename TwiCC sessions directly from their Session Flow cards.

### Changed

- **Web view theme synchronization** — Embedded web views now follow Boatyard’s selected appearance for a more consistent workspace.

## [0.9.10] - 2026-08-02

### Summary

- **v0.9.10: Session Flow Controls** — TwiCC Session Flow is easier to clean up and manage, with clearer lane naming, compact creation controls, and bulk archiving for completed work.

### Added

- **Archive all done sessions** — The Done lane now includes an Archive all action with a confirmation dialog, making it faster to clear completed sessions from the board.
- **Session creation controls in widgets** — TwiCC Session Flow controls for starting sessions and worktree sessions are now available directly from the widget.

### Changed

- **Done lane naming** — The former Testing & observing lane is now labeled Done, making the session flow easier to scan.
- **Cleaner lane headers** — Session Flow lane headers now use compact, accessible controls that leave more room for session cards.

## [0.9.9] - 2026-08-02

### Summary

- **v0.9.9: Reorderable Session Flow** — TwiCC Session Flow cards can now be manually rearranged so each lane matches your working order.

### Changed

- **Reorderable session cards** — TwiCC Session Flow cards can be moved within their lanes, making it easier to prioritize and organize active work.

## [0.9.8] - 2026-08-02

### Summary

- **v0.9.8: Session flow and sharper panes** — Boatyard adds a TwiCC session board, clearer pane identity, and a compact tab option for denser workspaces.

### Added

- **TwiCC Session Flow** — A new TwiCC pane and widget show sessions across In progress, Backlog, and Testing & observing lanes.
- **Session creation** — TwiCC sessions can be started directly from Boatyard, including sessions tied to a new or existing Git worktree.
- **Pier-assisted worktrees** — When Pier is available, Boatyard can use it to create and materialize the worktree before opening a TwiCC session.
- **Pane icons and favicons** — Pane tabs and picker menus now show built-in icons, plugin icons, site favicons, or a readable fallback initial.

### Changed

- **Compact pane tabs** — A new global setting can show only the current pane icon in the tab while keeping full labels in the pane selector.
- **Pane picker clarity** — The pane selector now keeps icons and names visible, making similar URLs and plugin panes easier to distinguish.
- **TwiCC session board layout** — The Session Flow pane can switch between vertical and horizontal layouts and remembers the choice per pane.

### Fixed

- **Favicon persistence** — Webapp favicons are saved and restored more reliably as pages load and navigate.
- **Active TwiCC session highlighting** — The Session Flow view tracks the currently open TwiCC session and updates as the pane URL changes.

### Documentation

- **Plugin pane icons** — Plugin API documentation now describes pane icons, icon-only tabs, favicon fallback behavior, and pane selector display.

## [0.9.7] - 2026-07-31

### Summary

- **v0.9.7: Richer Telegram updates** — Telegram project activity now shows formatted messages more faithfully while release and documentation tooling became safer.

### Added

- **Telegram rich messages** — Telegram updates now render rich text, links, mentions, and other formatted message content in real time.

### Fixed

- **Telegram message decoding** — Formatted Telegram messages are decoded more reliably instead of losing structure or showing raw markup.
- **Terminal startup** — Concurrent terminal startup is handled more reliably when multiple terminal-backed actions begin at the same time.

### Documentation

- **Screenshot capture** — Documentation screenshot tooling can reuse authenticated capture profiles, capture native dialogs, and redact sensitive content at the final capture step.
- **Capture reliability** — Workspace focus and redaction behavior were tightened so generated documentation screenshots are more stable.

### Internal

- **Release preflight** — Release commands now stop when changelog validation fails, preventing incomplete release updates.

## [0.9.6] - 2026-07-30

### Summary

- **v0.9.6: Cleaner project guidance** — Boatyard's built-in help and project sidebar menus are clearer and easier to use.

### Changed

- **Built-in manual** — The in-app manual now reflects Boatyard 0.9 workflows and explains source-first project setup more clearly.

### Fixed

- **Project sidebar menus** — Top bar context menus no longer overlap in the project sidebar.

## [0.9.5] - 2026-07-30

### Summary

- **v0.9.5: Project activity at a glance** — GitHub and Twicc project indicators now make pull requests, workflow results, and agent activity easier to scan from Boatyard.

### Added

- **GitHub project widget** — Projects can now show GitHub Actions runs and pull requests directly in Boatyard.
- **GitHub status icon** — The project list now surfaces prioritized GitHub activity so important workflow and pull request states are visible at a glance.
- **Twicc status icon** — Twicc project activity now appears with a dedicated status icon in project rows.

### Changed

- **Workflow run history** — GitHub workflow results now appear as clear state transitions with readable run titles.
- **Twicc activity feedback** — Twicc status animations and input pulses are more consistent across display modes.
- **Twicc unread completions** — Unread Twicc completions are prioritized contextually so finished work is easier to notice.
- **Worktree status rollup** — Twicc status now aggregates activity across a project's worktrees.

### Fixed

- **GitHub refresh behavior** — The GitHub widget refresh flow is more resilient when project data changes.
- **Twicc completion notifications** — Twicc completion notifications can now be acknowledged so completed activity stops demanding attention.

## [0.9.4] - 2026-07-28

### Summary

- **v0.9.4: Streamlined settings** — Redesigned navigation, compact extension controls, and automatic saving make global and project settings faster to manage.

### Changed

- **Settings navigation** — Global and project settings now use a clearer, consistent sidebar layout.
- **Automatic saving** — Setting changes now save when you leave a field, reducing manual save actions.
- **Extension settings** — Global extension settings are more compact and easier to browse and filter.
- **Save feedback** — Settings forms now provide consistent save status and error feedback.

## [0.9.3] - 2026-07-26

### Summary

- **v0.9.3: Smarter project panes** — Boatyard reuses existing web app panes, respects global Pier URLs, and keeps workspace state updates reliable.

### Changed

- **Web app pane reuse** — Opening a transient web app now reuses its existing pane instead of creating duplicates.
- **Global Pier URL** — Project panes now use the globally configured Pier URL when available.

### Fixed

- **Workspace state updates** — Workspace changes now return the correct updated state, preventing stale or inconsistent interface responses.

## [0.9.2] - 2026-07-22

### Summary

- **v0.9.2: Smoother project setup** — Boatyard improves project registration and restores reliable directory selection on KDE desktops.

### Added

- **TwiCC setup for restored projects** — Restored Boatyard projects can now be registered with TwiCC directly from project settings.

### Fixed

- **KDE directory picker** — Project directory selection now works correctly on KDE desktops.

## [0.9.1] - 2026-07-20

### Summary

- **v0.9.1: Profile migrations and password fixes** — Boatyard now moves profile data into a clearer layout while preserving saved credentials more reliably during updates.

### Changed

- **Profile storage layout** — Boatyard stores each configuration profile under a dedicated `profiles/` directory while keeping shared secrets, installed tools, and update files at the configuration root.

### Fixed

- **Saved web app passwords** — Passwords saved from web app panes are now written through the correct workspace password manager.
- **Legacy credential migration** — Saved credentials from older Boatyard state files remain available when profile configuration is split into newer storage files.

### Documentation

- **Profile configuration paths** — The README now documents the updated `profiles/default` layout and how shared credentials are stored.

### Internal

- **Changelog update formatting** — Release changelog updates now preserve spacing between sections.

## [0.9.0] - 2026-07-20

### Summary

- **v0.9.0: Split workspaces and safer profiles** — Boatyard can now split a workspace across synchronized windows while keeping profile data, saved passwords, and restored windows more reliable after updating.

### Added

- **Split screen windows** — Open a synchronized second workspace window from the top bar for side-by-side work on the same Boatyard session.
- **Concurrent profiles** — Run separate Boatyard profiles side by side without mixing projects, plugin state, terminal sessions, or saved credentials.

### Changed

- **Workspace session storage** — Boatyard now stores settings, projects, and window session snapshots separately so updates can migrate workspace data more reliably.
- **Per-window sidebar state** — Each workspace window keeps its own sidebar state instead of sharing collapsed or overlay behavior globally.
- **Telegram sessions** — Telegram connections are now kept per API credential set and shared safely across matching Boatyard profiles.

### Fixed

- **Saved web app passwords** — Passwords saved from web app panes are written to the correct workspace vault.
- **Password vault migration** — Existing saved passwords are preserved when Boatyard migrates older configuration files into the newer profile layout.
- **Restored window placement** — Workspace windows saved on disconnected displays reopen on an available screen.
- **Split window interactions** — Plugin updates reach every workspace window, sidebar overlays close more predictably, and closing the last window no longer shows an unnecessary prompt.

### Documentation

- **Concurrent profile usage** — The README now documents how to run and isolate multiple Boatyard profiles.

### Internal

- **Changelog update formatting** — Release changelog updates now preserve spacing between sections.

## [0.8.10] - 2026-07-17

### Summary

- **v0.8.10: Image messages and faster web app navigation** — Telegram conversations gain image support while web app menus, URL bookmarking, pinned projects, and update notices become easier to use.

### Added

- **Telegram image messages** — Paste supported images into Telegram conversations, send them with optional captions, and preview received images in the message list.
- **Telegram image viewer** — Open Telegram image messages in a larger overlay without leaving the conversation.
- **URL field actions** — Right-click a web app URL field to open the page externally or bookmark it to the current project.
- **Pinned project reordering** — Drag pinned projects in the top bar to choose their order.

### Changed

- **Web app tab menus** — Related web app entries are grouped under clearer menu sections, including URL-based entries.

### Fixed

- **Collapsed sidebar updates** — Available updates are now visible even when the project sidebar is collapsed.

## [0.8.9] - 2026-07-10

### Summary

- **v0.8.9: Web app menu polish** — Web app panes gain richer navigation and image menus, with more reliable overlays and TwiCC remote integration.

### Added

- **Navigation history menus** — Right-click the back or forward button in a web app pane to jump directly to a previous or next page.
- **Image context actions** — Web app right-click menus now include options to open, copy, or copy the address of images, including detected background images.

### Changed

- **TwiCC remote support** — When a TwiCC URL is configured, Boatyard uses TwiCC RPC for project lookup, process status, and project creation, while still falling back to the CLI when needed.

### Fixed

- **Top bar overlay stability** — Top bar widget menus now stay visually above web app panes and avoid interference from embedded web content.

## [0.8.8] - 2026-07-09

### Summary

- **v0.8.8: TwiCC menu stability** — The TwiCC top bar usage menu now opens more reliably without layout shifts.

### Fixed

- **Stable TwiCC usage menu** — Right-clicking the TwiCC top bar usage chip now positions its display menu within the window and keeps the surrounding top bar layout steady.

## [0.8.7] - 2026-07-09

### Summary

- **v0.8.7: Top bar usage widgets** — TwiCC usage is now easier to monitor from a compact top bar chip with a configurable widget menu.

### Added

- **Top bar widgets** — Supported widgets can now appear in the top bar between pinned projects and app actions.
- **TwiCC usage chip** — TwiCC usage now has a compact top bar view showing per-provider 5h and 7d usage.
- **Widget toggles** — Right-click the top bar to choose which available top bar widgets are shown.

### Changed

- **Cleaner project dashboards** — App-wide TwiCC usage no longer needs to appear as a repeated widget on every project dashboard.

### Documentation

- **Plugin widget API** — Plugin documentation now covers the top bar widget scope and compact renderer support.

## [0.8.6] - 2026-07-08

### Summary

- **v0.8.6: Git remote refresh** — Project settings can re-check a project directory and fill in repository links after a remote is added.

### Added

- **Git URL refresh** — Project settings now include a Refresh button that re-detects the Git remote and updates the Git URL and Repo URL fields.

### Fixed

- **Projects created before first push** — The Repo tab can become available after adding a Git remote, without recreating the project.

### Internal

- **Agent update changelog diff** — Release workflow now shows the changelog diff after updating the agent.

## [0.8.5] - 2026-07-08

### Summary

- **v0.8.5: Reliable overlays** — Boatyard keeps dialogs and overlays usable when web apps are active behind them.

### Fixed

- **Overlay dialogs over web apps** — Changelog and other dialogs no longer become hidden behind live web app views while the backdrop blocks the interface.
- **Sidebar hover overlay behavior** — Closing the sidebar hover overlay no longer re-enables web app views that are still covered by another open dialog or tour step.
- **Startup web app visibility** — Web apps that appear while an overlay is already open now stay hidden until the overlay is dismissed.

## [0.8.4] - 2026-07-07

### Summary

- **v0.8.4: Smoother web app reopening** — Boatyard avoids unnecessary reloads when restoring or showing a web app that is already on the requested page.

### Fixed

- **Web app URL sync** — Web apps now keep their URL state aligned without reloading when the active page already matches the requested address.

## [0.8.3] - 2026-07-07

### Summary

- **v0.8.3: Faster project navigation** — Boatyard adds pinned project shortcuts and a collapsible sidebar so project workspaces take less space and stay quicker to reach.

### Added

- **Pinned projects** — Projects can now be pinned from their context menu and opened from shortcut buttons in the top bar.
- **Collapsible sidebar** — The project sidebar can now collapse into a narrow rail and reopen temporarily on hover, focus, or click.
- **Remembered sidebar layout** — Boatyard now restores pinned projects and the sidebar collapsed state across launches.

### Fixed

- **Removed project cleanup** — Deleted projects are now also removed from pinned shortcuts.
- **Sidebar overlay behavior** — Temporary sidebar overlays now avoid interfering with visible web app panes and close after project selection or Escape.

## [0.8.2] - 2026-07-06

### Summary

- **v0.8.2: Smoother pane workspaces** — Boatyard improves split-pane resizing, keeps panes stable across layout changes, and adds mobile viewport tools for development apps.

### Added

- **Mobile viewport mode** — Development web apps can now switch panes into mobile viewport presets for checking smaller layouts.
- **Viewport bookmarks** — Mobile viewport sizes can be saved and reused from pane controls.

### Changed

- **Pane reuse** — Layout-only changes and web app switches now preserve existing panes more often instead of rebuilding them.
- **Splitter feedback** — Split resizers now highlight on hover, making draggable pane dividers easier to spot.
- **Password autofill icon** — Password autofill now uses a clearer key icon.

### Fixed

- **Pane resizing stability** — Split panes now resize more reliably after layout changes and splitter rotation.
- **Narrow pane layouts** — Split panes can shrink further, reducing unwanted layout pressure in tight spaces.
- **Pane action buttons** — Reused panes now keep their action buttons in sync after layout updates.

### Internal

- **Changelog session handling** — Changelog generation no longer persists Codex changelog sessions.
- **Update comparison coverage** — Added regression coverage for version comparison behavior.

## [0.8.1] - 2026-06-26

### Summary

- **v0.8.1: Smarter link opening** — Boatyard refines web app link-opening rules with project-specific pane targets, editable URL patterns, and better handling for modified link clicks.

### Added

- **Project URL opening rules** — Projects can now keep their own saved URL opening rules, including rules that target an existing pane in that project.
- **URL pattern matching** — Saved link-opening rules can now use wildcard URL patterns such as `https://example.com/*`.
- **Modified link clicks** — Ctrl-click, Command-click, and middle-click links inside web apps now route through Boatyard's link-opening flow instead of bypassing it.
- **Rule layout previews** — Existing-pane rules now show a mini pane layout that highlights the source and target panes.

### Changed

- **Open dialog defaults** — When a saved rule matches a link, the open dialog now preselects that rule's target, scope, and pattern.
- **Rule scopes** — URL opening rules now focus on URL patterns and source apps, making saved behavior easier to understand and reuse.
- **Global rule control** — The open dialog now separates saving a rule from applying it globally, while keeping existing-pane rules tied to the current project.

### Fixed

- **Stale pane targets** — Saved rules that point to missing panes are ignored instead of applying to an unavailable destination.
- **Rule editing clarity** — Project-specific and existing-pane rules now preserve pane labels and show clearer source, target, and scope details while editing.

## [0.8.0] - 2026-06-25

### Summary

- **v0.8.0: Web app routing polish** — Boatyard adds finer control over where web app links open, improves split-pane behavior, and polishes settings and web app presentation.

### Added

- **Web app pane targets** — Links from web apps can now be opened directly in an existing pane, with a visual pane picker and optional saved rules for the source pane.

### Changed

- **Split panes** — Splitting a pane now opens the manual in the new pane when available, keeping the current web app in place.
- **Project settings layout** — Project settings now use a denser two-column layout that keeps related controls easier to scan.

### Fixed

- **Custom URL backgrounds** — Custom URL web apps now use a white loading background, reducing dark flashes on light websites.
- **Web app framing** — Embedded web apps are inset slightly so their content fits the pane more cleanly.

### Internal

- **TypeScript migration** — The app, built-in plugins, scripts, and tests were migrated to strict TypeScript with a compiled build pipeline.

## [0.7.4] - 2026-06-23

### Summary

- **v0.7.4: Gauge and changelog polish** — Boatyard improves TwiCC usage visuals and makes changelog version menus easier to read.

### Fixed

- **Twicc burn gauges** — Burn-rate gauges now scale correctly above normal usage and show over-limit usage more clearly.
- **Changelog version menus** — Version dropdown options now use readable colors in the changelog and plugin settings dialogs.

## [0.7.3] - 2026-06-23

### Summary

- **v0.7.3: Overlay freeze polish** — Boatyard improves dialog behavior over embedded web apps so update-era overlays feel steadier and less intrusive.

### Fixed

- **Overlay dialogs over web apps** — Dialogs that freeze overlapping web app content now wait for web app visibility to sync and use the visible dialog content bounds, reducing stale or incorrect freeze areas.

## [0.7.2] - 2026-06-23

### Summary

- **v0.7.2: Pier worktree controls** — Boatyard adds hands-on Pier worktree management and polishes pane controls and overlay behavior.

### Added

- **Pier worktree creation** — Create a new Pier worktree from the Pier widget, with branch, base ref, path, and start-after-create options.
- **Pier worktree removal** — Remove Pier worktrees from the widget, with confirmation options for forced removal and snapshot purging.
- **Worktree path pattern** — Configure the default Pier worktree path using project, repository, and worktree tokens.

### Changed

- **Pier widget actions** — The Pier widget now groups New and Refresh controls in the header and shows per-worktree removal controls.
- **Widget titles** — Project widgets use more consistent, compact title styling across Pier, terminal, Hawser, Telegram, and color palette widgets.
- **Pane expansion controls** — Hovering or focusing the expand control now previews the pane group that will expand, and active shrink controls are easier to recognize.

### Fixed

- **Overlay dialogs over web apps** — Settings, changelog, group, and URL dialogs now freeze overlapping web app content more consistently to prevent embedded views from interfering with dialogs.

## [0.7.1] - 2026-06-22

### Summary

- **v0.7.1: Terminal tab controls** — Boatyard makes terminal shell tabs easier to manage, scroll, and organize in pane layouts.

### Added

- **Terminal tab context menu** — Right-click a shell tab to rename it, open a new shell to its right, or close it.
- **Scrollable shell tabs** — Terminal tab bars now support horizontal scrolling with arrow controls and mouse wheel gestures when many shells are open.

### Changed

- **New shell placement** — Creating a shell from a terminal pane now places it next to the active shell instead of always appending it at the end.
- **Pane terminal tabs** — Terminal panes now keep shell tabs in the pane tab area, making multi-pane terminal layouts easier to scan.
- **Shell closing flow** — Closing a shell now happens from the tab menu, with the close action disabled when only one shell remains.

## [0.7.0] - 2026-06-22

### Summary

- **v0.7.0: Pane focus controls** — Boatyard adds quick pane expansion controls so multi-pane web app layouts are easier to focus and restore.

### Added

- **Pane expand and shrink controls** — Web app panes now include toolbar buttons for temporarily focusing one pane and returning to the previous split layout.
- **Remembered pane focus** — Expanded pane state is now saved with the project layout, so focused panes stay consistent after the workspace reloads.

## [0.6.1] - 2026-06-21

### Summary

- **v0.6.1: Sidebar workflow polish** — Boatyard makes project navigation easier to search and organize, while surfacing ready-to-install updates directly in the sidebar.

### Added

- **Project search** — The sidebar can now filter projects by name, slug, source path, or group.
- **Create group from project** — Project rows now offer a context menu action for creating a new group around that project.
- **Sidebar update notice** — Downloaded updates now appear in the sidebar with a restart button when they are ready to install.
- **Web app hard reload** — Web app panes now offer a hard reload action that clears cache before refreshing.

### Changed

- **Group explode confirmation** — Exploding a project group now uses a simpler confirmation dialog without requiring the group name to be typed.
- **Grouped project badges** — Collapsed groups now show separate status badges for their projects instead of merging everything into one combined badge.

## [0.6.0] - 2026-06-20

### Summary

- **v0.6.0: Project group organization** — Boatyard adds collapsible project groups with smoother sidebar organization, drag-and-drop, and group management controls.

### Added

- **Project groups** — Projects can now be assigned to named groups and collapsed in the sidebar.
- **Group management menu** — Project groups can be renamed or exploded from a context menu without editing each project one by one.

### Changed

- **Project sidebar dragging** — Dragging projects now shows insertion targets and supports moving projects into, out of, and between groups.
- **Expanded group layout** — Expanded groups now use a compact rail for collapsing and dragging while keeping project rows easy to scan.
- **AppImage launcher path** — AppImage installs now consistently use `~/.local/bin/boatyard` for the terminal launcher.

### Fixed

- **Terminal status display** — Terminal panes no longer show diagnostic chunk counters in the status line.

### Documentation

- **AppImage setup** — The README now links to the hosted documentation and clarifies how to launch Boatyard after AppImage setup.

## [0.5.0] - 2026-06-20

### Summary

- **v0.5.0: Terminal and update polish** — Boatyard improves terminal stability, makes web app overlays less disruptive, and adds easier access to changelog history.

### Added

- **Changelog history** — The update panel now includes a Changelog button for reviewing release notes from inside Boatyard.

### Changed

- **Terminal display** — Embedded terminals now hide the tmux status bar so the terminal area stays cleaner.
- **Web app overlays** — Overlay blur is now off by default, keeping web apps easier to read when dialogs or menus appear.
- **Update status** — Update checks now show clearer checked-at timestamps and keep the latest check result visible in the update panel.

### Fixed

- **Terminal rendering stability** — Terminal panes now resize and refresh more reliably, reducing stale layouts and delayed tab updates.
- **Overlay responsiveness** — Web apps are now frozen only when an overlay actually covers them, avoiding unnecessary interruptions in other panes.
- **What's new tracking** — Post-update release notes now use the stored previous app version instead of relying on restart environment state.

## [0.4.5] - 2026-06-20

### Summary

- **v0.4.5: Update and editing polish** — Boatyard adds post-update release notes, improves pane and widget editing feedback, and clarifies Linux install guidance.

### Added

- **What's new after updates** — Boatyard can now show release notes after an update, including highlights from versions you skipped.

### Changed

- **Pane controls** — Split, close, navigation, autofill, and widget-pane actions now use clearer icon buttons.
- **Project creation flow** — The source path field now appears first and receives focus so project details can be derived sooner.
- **Widget edit dragging** — Moving widgets now shows a better-aligned drop preview, clearer trash dropzone feedback, and calmer inactive tabs.

### Fixed

- **Widget resize feedback** — The active resize border or corner now stays highlighted throughout the resize gesture.
- **What's new filtering** — Documentation-only entries and maintainer workflow notes no longer appear in Boatyard's in-app post-update changelog.

### Documentation

- **AppImage install guidance** — Linux users now get clearer README steps for downloading the AppImage, making it executable, first-run setup, and symlink behavior.

### Internal

- **Changelog generation** — `make changelog` now generates structured changelog data for both `CHANGELOG.md` and the in-app What's new dialog.
- **Release workflow** — Release preparation now keeps changelog data and app versioning in sync before publishing.
